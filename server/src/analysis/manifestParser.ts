/**
 * Manifest Parsers for Deterministic Dependency Analysis
 * Supports package.json, requirements.txt, pyproject.toml, go.mod, Cargo.toml, pom.xml, composer.json.
 */

import type { DependencyEntry, ManifestAnalysis } from './types.ts';

export class ManifestParser {
  /**
   * Parse package.json
   */
  static parsePackageJson(
    content: string,
    manifestPath = 'package.json',
    discoveredPaths: string[] = []
  ): ManifestAnalysis {
    const directDependencies: DependencyEntry[] = [];
    const devDependencies: DependencyEntry[] = [];
    let scripts: Record<string, string> = {};

    try {
      const parsed = JSON.parse(content);
      scripts = parsed.scripts || {};

      if (parsed.dependencies && typeof parsed.dependencies === 'object') {
        for (const [name, version] of Object.entries(parsed.dependencies)) {
          directDependencies.push({
            name,
            version: String(version),
            isDev: false,
            ecosystem: 'npm',
            sourceManifest: manifestPath,
          });
        }
      }

      if (parsed.devDependencies && typeof parsed.devDependencies === 'object') {
        for (const [name, version] of Object.entries(parsed.devDependencies)) {
          devDependencies.push({
            name,
            version: String(version),
            isDev: true,
            ecosystem: 'npm',
            sourceManifest: manifestPath,
          });
        }
      }
    } catch (err) {
      console.warn(`Failed to parse ${manifestPath} as JSON:`, err);
    }

    // Check for corresponding lockfile
    const dir = manifestPath.includes('/')
      ? manifestPath.slice(0, manifestPath.lastIndexOf('/') + 1)
      : '';
    const lockfileCandidates = [
      `${dir}package-lock.json`,
      `${dir}pnpm-lock.yaml`,
      `${dir}yarn.lock`,
      `${dir}bun.lockb`,
    ];
    const foundLockfile = lockfileCandidates.find((l) => discoveredPaths.includes(l));

    return {
      manifestPath,
      ecosystem: 'npm',
      directDependencies,
      devDependencies,
      totalDependencies: directDependencies.length + devDependencies.length,
      lockfilePresent: !!foundLockfile,
      lockfilePath: foundLockfile,
      scriptsConfigured: scripts,
    };
  }

  /**
   * Parse Python requirements.txt
   */
  static parseRequirementsTxt(
    content: string,
    manifestPath = 'requirements.txt'
  ): ManifestAnalysis {
    const directDependencies: DependencyEntry[] = [];
    const lines = content.split(/\r?\n/);

    for (const rawLine of lines) {
      const line = rawLine.trim();
      // Skip empty lines, comments, and pip flags
      if (!line || line.startsWith('#') || line.startsWith('-')) {
        continue;
      }

      // Match dependency name and optional version specification
      const match = line.match(/^([A-Za-z0-9_.-]+)(.*)$/);
      if (match) {
        const name = match[1];
        const versionSpec = match[2]?.trim() || undefined;
        directDependencies.push({
          name,
          version: versionSpec,
          isDev: false,
          ecosystem: 'pypi',
          sourceManifest: manifestPath,
        });
      }
    }

    return {
      manifestPath,
      ecosystem: 'pypi',
      directDependencies,
      devDependencies: [],
      totalDependencies: directDependencies.length,
      lockfilePresent: false,
    };
  }

  /**
   * Parse Python pyproject.toml (Poetry key=version tables + PEP 621 / dependency-groups arrays)
   */
  static parsePyprojectToml(
    content: string,
    manifestPath = 'pyproject.toml',
    discoveredPaths: string[] = []
  ): ManifestAnalysis {
    const directDependencies: DependencyEntry[] = [];
    const devDependencies: DependencyEntry[] = [];
    const seen = new Set<string>();

    const lines = content.split(/\r?\n/);
    let currentSection = '';
    let inArrayKey: 'direct' | 'dev' | null = null;

    const addDep = (rawSpec: string, isDev: boolean) => {
      const cleaned = rawSpec.trim().replace(/^["']|["'],?$/g, '').trim();
      if (!cleaned || cleaned.startsWith('#')) return;
      const specMatch = cleaned.match(/^([A-Za-z0-9_.-]+)(?:\[[^\]]*\])?(.*)$/);
      if (!specMatch) return;
      const name = specMatch[1];
      if (name.toLowerCase() === 'python') return;
      const key = `${isDev ? 'dev' : 'direct'}:${name.toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      const version = specMatch[2]?.trim().replace(/[,;].*$/, '').trim() || undefined;
      const entry: DependencyEntry = {
        name,
        version,
        isDev,
        ecosystem: 'pypi',
        sourceManifest: manifestPath,
      };
      if (isDev) devDependencies.push(entry);
      else directDependencies.push(entry);
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;

      if (line.startsWith('[') && line.endsWith(']') && !inArrayKey) {
        currentSection = line.slice(1, -1).trim();
        continue;
      }

      if (inArrayKey) {
        if (line.startsWith(']')) {
          inArrayKey = null;
          continue;
        }
        for (const qMatch of line.matchAll(/["']([^"']+)["']/g)) {
          addDep(qMatch[1], inArrayKey === 'dev');
        }
        if (line.endsWith(']')) inArrayKey = null;
        continue;
      }

      // PEP 621 arrays: dependencies = [ ... ] or [dependency-groups] dev = [ ... ]
      const arrayStartMatch = line.match(/^([A-Za-z0-9_.-]+)\s*=\s*\[(.*)$/);
      if (
        arrayStartMatch &&
        (currentSection === 'project' ||
          currentSection === 'project.optional-dependencies' ||
          currentSection === 'dependency-groups' ||
          currentSection.includes('dependencies'))
      ) {
        const keyName = arrayStartMatch[1].toLowerCase();
        const isDepArray =
          keyName === 'dependencies' ||
          currentSection === 'dependency-groups' ||
          currentSection === 'project.optional-dependencies';
        if (isDepArray) {
          const isDev =
            currentSection === 'dependency-groups' ||
            currentSection === 'project.optional-dependencies' ||
            keyName === 'dev' ||
            keyName === 'test';
          const rest = arrayStartMatch[2];
          for (const qMatch of rest.matchAll(/["']([^"']+)["']/g)) {
            addDep(qMatch[1], isDev);
          }
          if (!rest.includes(']')) {
            inArrayKey = isDev ? 'dev' : 'direct';
          }
          continue;
        }
      }

      // Legacy Poetry key = "version"
      const kvMatch = line.match(/^([A-Za-z0-9_.-]+)\s*=\s*["']?([^"']+)["']?/);
      if (kvMatch && currentSection.includes('dependencies')) {
        const name = kvMatch[1];
        const version = kvMatch[2];
        if (name.toLowerCase() === 'python') continue;
        const isDev = currentSection.includes('dev') || currentSection.includes('group.dev');
        const key = `${isDev ? 'dev' : 'direct'}:${name.toLowerCase()}`;
        if (!seen.has(key)) {
          seen.add(key);
          const entry: DependencyEntry = {
            name,
            version,
            isDev,
            ecosystem: 'pypi',
            sourceManifest: manifestPath,
          };
          if (isDev) devDependencies.push(entry);
          else directDependencies.push(entry);
        }
      }
    }

    const dir = manifestPath.includes('/')
      ? manifestPath.slice(0, manifestPath.lastIndexOf('/') + 1)
      : '';
    const lockfilePresent = discoveredPaths.some((p) =>
      p.endsWith(`${dir}poetry.lock`) ||
      p.endsWith(`${dir}Pipfile.lock`) ||
      p.endsWith(`${dir}uv.lock`) ||
      p === 'uv.lock' ||
      p === 'poetry.lock'
    );

    return {
      manifestPath,
      ecosystem: 'pypi',
      directDependencies,
      devDependencies,
      totalDependencies: directDependencies.length + devDependencies.length,
      lockfilePresent,
    };
  }

  /**
   * Parse Go go.mod
   */
  static parseGoMod(
    content: string,
    manifestPath = 'go.mod',
    discoveredPaths: string[] = []
  ): ManifestAnalysis {
    const directDependencies: DependencyEntry[] = [];
    const lines = content.split(/\r?\n/);
    let inRequireBlock = false;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('//')) continue;

      if (line.startsWith('require (')) {
        inRequireBlock = true;
        continue;
      }
      if (inRequireBlock && line === ')') {
        inRequireBlock = false;
        continue;
      }

      if (inRequireBlock) {
        const parts = line.split(/\s+/);
        if (parts.length >= 2) {
          directDependencies.push({
            name: parts[0],
            version: parts[1],
            isDev: false,
            ecosystem: 'go',
            sourceManifest: manifestPath,
          });
        }
      } else if (line.startsWith('require ')) {
        const parts = line.slice(8).trim().split(/\s+/);
        if (parts.length >= 2) {
          directDependencies.push({
            name: parts[0],
            version: parts[1],
            isDev: false,
            ecosystem: 'go',
            sourceManifest: manifestPath,
          });
        }
      }
    }

    return {
      manifestPath,
      ecosystem: 'go',
      directDependencies,
      devDependencies: [],
      totalDependencies: directDependencies.length,
      lockfilePresent: discoveredPaths.includes('go.sum'),
      lockfilePath: discoveredPaths.includes('go.sum') ? 'go.sum' : undefined,
    };
  }

  /**
   * Parse Rust Cargo.toml ([dependencies], [dev-dependencies], [build-dependencies], [target.*.dependencies], [dependencies.<crate>])
   */
  static parseCargoToml(
    content: string,
    manifestPath = 'Cargo.toml',
    discoveredPaths: string[] = []
  ): ManifestAnalysis {
    const directDependencies: DependencyEntry[] = [];
    const devDependencies: DependencyEntry[] = [];
    const seen = new Set<string>();

    const lines = content.split(/\r?\n/);
    let currentSection = '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;

      if (line.startsWith('[') && line.endsWith(']')) {
        currentSection = line.slice(1, -1).trim();
        // Handle sub-table syntax like [dependencies.clap] or [dev-dependencies.foo]
        const subTableMatch = currentSection.match(
          /^(?:target\.[^.]+\.)?(dependencies|dev-dependencies|build-dependencies)\.([A-Za-z0-9_-]+)$/
        );
        if (subTableMatch) {
          const isDev = subTableMatch[1] !== 'dependencies';
          const crateName = subTableMatch[2];
          const key = `${isDev ? 'dev' : 'direct'}:${crateName.toLowerCase()}`;
          if (!seen.has(key)) {
            seen.add(key);
            const entry: DependencyEntry = {
              name: crateName,
              version: undefined,
              isDev,
              ecosystem: 'cargo',
              sourceManifest: manifestPath,
            };
            if (isDev) devDependencies.push(entry);
            else directDependencies.push(entry);
          }
        }
        continue;
      }

      const match = line.match(/^([A-Za-z0-9_-]+)\s*=\s*(.*)$/);
      if (match) {
        const isStandardDep =
          currentSection === 'dependencies' ||
          currentSection === 'workspace.dependencies' ||
          /^target\.[^.]+\.dependencies$/.test(currentSection);
        const isDev =
          currentSection === 'dev-dependencies' ||
          currentSection === 'build-dependencies' ||
          /^target\.[^.]+\.(dev-dependencies|build-dependencies)$/.test(currentSection);

        if (isStandardDep || isDev) {
          const name = match[1];
          const val = match[2];
          const key = `${isDev ? 'dev' : 'direct'}:${name.toLowerCase()}`;
          if (!seen.has(key)) {
            seen.add(key);
            const entry: DependencyEntry = {
              name,
              version: val.replace(/["'{}]/g, '').trim(),
              isDev,
              ecosystem: 'cargo',
              sourceManifest: manifestPath,
            };
            if (isDev) devDependencies.push(entry);
            else directDependencies.push(entry);
          }
        }
      }
    }

    return {
      manifestPath,
      ecosystem: 'cargo',
      directDependencies,
      devDependencies,
      totalDependencies: directDependencies.length + devDependencies.length,
      lockfilePresent: discoveredPaths.includes('Cargo.lock'),
      lockfilePath: discoveredPaths.includes('Cargo.lock') ? 'Cargo.lock' : undefined,
    };
  }

  /**
   * Parse Maven pom.xml
   */
  static parsePomXml(
    content: string,
    manifestPath = 'pom.xml'
  ): ManifestAnalysis {
    const directDependencies: DependencyEntry[] = [];
    const devDependencies: DependencyEntry[] = [];
    const seen = new Set<string>();

    const depRegex = /<dependency>([\s\S]*?)<\/dependency>/gi;
    for (const m of content.matchAll(depRegex)) {
      const block = m[1];
      const artifactMatch = block.match(/<artifactId>\s*([^<\s]+)\s*<\/artifactId>/i);
      if (!artifactMatch) continue;
      const versionMatch = block.match(/<version>\s*([^<\s]+)\s*<\/version>/i);
      const scopeMatch = block.match(/<scope>\s*([^<\s]+)\s*<\/scope>/i);
      const artifact = artifactMatch[1];
      const isDev = scopeMatch ? scopeMatch[1].toLowerCase() === 'test' : false;
      const key = `${isDev ? 'dev' : 'direct'}:${artifact.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const entry: DependencyEntry = {
        name: artifact,
        version: versionMatch?.[1],
        isDev,
        ecosystem: 'maven',
        sourceManifest: manifestPath,
      };
      if (isDev) devDependencies.push(entry);
      else directDependencies.push(entry);
    }

    return {
      manifestPath,
      ecosystem: 'maven',
      directDependencies,
      devDependencies,
      totalDependencies: directDependencies.length + devDependencies.length,
      lockfilePresent: false,
    };
  }

  /**
   * Parse Gradle build.gradle / build.gradle.kts
   */
  static parseBuildGradle(
    content: string,
    manifestPath = 'build.gradle'
  ): ManifestAnalysis {
    const directDependencies: DependencyEntry[] = [];
    const devDependencies: DependencyEntry[] = [];
    const seen = new Set<string>();

    const depLineRegex =
      /\b(implementation|api|runtimeOnly|compileOnly|testImplementation|testRuntimeOnly)\s*(?:\(|\s)['"]([^:'"]+):([^:'"]+)(?::([^'"]+))?['"]/gi;
    for (const m of content.matchAll(depLineRegex)) {
      const scope = m[1].toLowerCase();
      const artifact = m[3];
      const version = m[4];
      const isDev = scope.startsWith('test');
      const key = `${isDev ? 'dev' : 'direct'}:${artifact.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const entry: DependencyEntry = {
        name: artifact,
        version,
        isDev,
        ecosystem: 'maven',
        sourceManifest: manifestPath,
      };
      if (isDev) devDependencies.push(entry);
      else directDependencies.push(entry);
    }

    return {
      manifestPath,
      ecosystem: 'maven',
      directDependencies,
      devDependencies,
      totalDependencies: directDependencies.length + devDependencies.length,
      lockfilePresent: false,
    };
  }

  /**
   * Parse Python setup.py (setuptools metadata & install_requires)
   */
  static parseSetupPy(
    content: string,
    manifestPath = 'setup.py'
  ): ManifestAnalysis {
    const directDependencies: DependencyEntry[] = [];
    const seen = new Set<string>();

    if (/setuptools/i.test(content)) {
      seen.add('setuptools');
      directDependencies.push({
        name: 'setuptools',
        isDev: false,
        ecosystem: 'pypi',
        sourceManifest: manifestPath,
      });
    }

    const reqBlockMatch = content.match(/install_requires\s*=\s*\[([\s\S]*?)\]/);
    if (reqBlockMatch) {
      for (const qMatch of reqBlockMatch[1].matchAll(/["']([^"']+)["']/g)) {
        const depName = qMatch[1].match(/^([A-Za-z0-9_.-]+)/)?.[1];
        if (depName && !seen.has(depName.toLowerCase())) {
          seen.add(depName.toLowerCase());
          directDependencies.push({
            name: depName,
            isDev: false,
            ecosystem: 'pypi',
            sourceManifest: manifestPath,
          });
        }
      }
    }

    return {
      manifestPath,
      ecosystem: 'pypi',
      directDependencies,
      devDependencies: [],
      totalDependencies: directDependencies.length,
      lockfilePresent: false,
    };
  }
}
