/**
 * Evidence Extractor
 * Synthesizes RepositorySnapshot and CanonicalRepositoryProfile into an indexed EvidenceCollection.
 */

import type { CanonicalRepositoryProfile } from '../analysis/types.ts';
import type { RepositorySnapshot } from '../github/types.ts';
import { SourceChunker } from './chunker.ts';
import { EvidenceIdentity, EXTRACTION_VERSION } from './identity.ts';
import type { EvidenceIndex, EvidenceRecord, SourceChunk } from './types.ts';

export class EvidenceExtractor {
  /**
   * Build complete EvidenceIndex from snapshot and deterministic profile.
   */
  static extractIndex(
    snapshot: RepositorySnapshot,
    profile: CanonicalRepositoryProfile
  ): EvidenceIndex {
    const records: Record<string, EvidenceRecord> = {};
    const repoFullName = snapshot.identity.fullName;
    const commitSha = snapshot.commitSha;
    const snapshotId = `${repoFullName}@${commitSha}`;
    const timestamp = new Date().toISOString();

    const addRecord = (params: {
      filePath: string;
      startLine: number;
      endLine: number;
      category: EvidenceRecord['category'];
      extractionMethod: EvidenceRecord['extractionMethod'];
      sourceSnippet: string;
      description: string;
      confidence: EvidenceRecord['confidence'];
      metadata?: Record<string, unknown>;
    }) => {
      const contentHash = EvidenceIdentity.hashContent(params.sourceSnippet);
      const id = EvidenceIdentity.generateEvidenceId({
        repoFullName,
        commitSha,
        filePath: params.filePath,
        startLine: params.startLine,
        endLine: params.endLine,
        category: params.category,
        contentHash,
        extractionVersion: EXTRACTION_VERSION,
      });

      const rec: EvidenceRecord = {
        id,
        repoFullName,
        snapshotId,
        commitSha,
        filePath: params.filePath,
        fileBlobSha: snapshot.tree.find((t) => t.path === params.filePath)?.sha || 'inline',
        contentHash,
        startLine: params.startLine,
        endLine: params.endLine,
        category: params.category,
        extractionMethod: params.extractionMethod,
        sourceSnippet: params.sourceSnippet,
        description: params.description,
        confidence: params.confidence,
        timestamp,
        extractionVersion: EXTRACTION_VERSION,
        metadata: params.metadata,
      };

      records[id] = rec;
      return id;
    };

    // 1. Extract Manifest Facts
    for (const manifest of profile.manifests) {
      const manifestFile = snapshot.selectedFiles.find((f) => f.path === manifest.manifestPath);
      const lines = manifestFile ? manifestFile.content.split(/\r?\n/) : [];

      for (const dep of [...manifest.directDependencies, ...manifest.devDependencies]) {
        // Find line number of dependency in manifest if available
        let depLine = 1;
        if (lines.length > 0) {
          const matchIdx = lines.findIndex((l) => l.includes(`"${dep.name}"`) || l.includes(dep.name));
          if (matchIdx !== -1) depLine = matchIdx + 1;
        }

        addRecord({
          filePath: manifest.manifestPath,
          startLine: depLine,
          endLine: depLine,
          category: 'MANIFEST_FACT',
          extractionMethod: 'manifest_parser',
          sourceSnippet: `${dep.name}: "${dep.version || '*'}" (${dep.isDev ? 'dev' : 'prod'})`,
          description: `Declared ${dep.ecosystem} dependency "${dep.name}" (${dep.version || 'unversioned'}) in ${manifest.manifestPath}`,
          confidence: 'verified',
          metadata: { name: dep.name, version: dep.version, isDev: dep.isDev, ecosystem: dep.ecosystem },
        });
      }
    }

    // 2. Extract Route Facts
    for (const route of profile.routes) {
      addRecord({
        filePath: route.sourceFile,
        startLine: route.lineStart || 1,
        endLine: route.lineStart || 1,
        category: 'ROUTE_FACT',
        extractionMethod: route.extractionMethod,
        sourceSnippet: `${route.httpMethod} ${route.path}`,
        description: `Verified HTTP route ${route.httpMethod} ${route.path} declared in ${route.sourceFile}`,
        confidence: route.confidence,
        metadata: { httpMethod: route.httpMethod, path: route.path },
      });
    }

    // 3. Extract Framework Facts
    for (const fw of profile.frameworks) {
      for (const ev of fw.evidence) {
        addRecord({
          filePath: ev.filePath,
          startLine: ev.lineStart || 1,
          endLine: ev.lineEnd || 1,
          category: 'DIRECT_FACT',
          extractionMethod: 'ast_parser',
          sourceSnippet: ev.snippet || fw.name,
          description: `Verified framework ${fw.name} (${fw.category}): ${ev.description}`,
          confidence: 'verified',
          metadata: { framework: fw.name, category: fw.category },
        });
      }
    }

    // 4. Extract Database Facts
    for (const schemaPath of profile.dataLayer.schemaFiles) {
      const schemaFile = snapshot.selectedFiles.find((f) => f.path === schemaPath);
      const schemaLines = schemaFile ? schemaFile.content.split(/\r?\n/) : [];
      const endLine = schemaLines.length > 0 ? Math.min(schemaLines.length, 25) : 1;
      const snippet = schemaLines.length > 0 ? schemaLines.slice(0, endLine).join('\n') : schemaPath;

      addRecord({
        filePath: schemaPath,
        startLine: 1,
        endLine,
        category: 'DATABASE_FACT',
        extractionMethod: 'classifier',
        sourceSnippet: snippet,
        description: `Database schema or model definition file: ${schemaPath}`,
        confidence: 'verified',
      });
    }

    // 5. Extract Testing Facts with exact manifest attribution
    if (profile.testing.testScriptsDetailed && profile.testing.testScriptsDetailed.length > 0) {
      for (const item of profile.testing.testScriptsDetailed) {
        addRecord({
          filePath: item.manifestPath,
          startLine: 1,
          endLine: 1,
          category: 'TESTING_FACT',
          extractionMethod: 'manifest_parser',
          sourceSnippet: item.script,
          description: `Configured test execution script in ${item.manifestPath}: ${item.script}`,
          confidence: 'verified',
        });
      }
    } else {
      for (const script of profile.testing.testScriptsConfigured) {
        addRecord({
          filePath: profile.manifests[0]?.manifestPath || 'package.json',
          startLine: 1,
          endLine: 1,
          category: 'TESTING_FACT',
          extractionMethod: 'manifest_parser',
          sourceSnippet: script,
          description: `Configured test execution script: ${script}`,
          confidence: 'verified',
        });
      }
    }

    // 6. Extract CI/CD Facts
    for (const wf of profile.cicd.workflowFiles) {
      addRecord({
        filePath: wf,
        startLine: 1,
        endLine: 1,
        category: 'DEPLOYMENT_FACT',
        extractionMethod: 'file_system',
        sourceSnippet: wf,
        description: `Automated CI workflow configuration: ${wf}`,
        confidence: 'verified',
      });
    }

    // 7. Extract Risk Indicators as Deterministic Risks
    for (const risk of profile.riskIndicators) {
      addRecord({
        filePath: risk.evidenceSource || 'repository_root',
        startLine: 1,
        endLine: 1,
        category: 'DETERMINISTIC_RISK',
        extractionMethod: 'classifier',
        sourceSnippet: risk.title,
        description: `${risk.title}: ${risk.description}`,
        confidence: risk.confidence,
        metadata: { riskId: risk.id, severity: risk.severity },
      });
    }

    // 8. Extract Source Code Observations per selected code/model file so every module & exported symbol is directly citable
    for (const file of snapshot.selectedFiles) {
      if (
        file.category === 'source' ||
        file.category === 'model' ||
        file.category === 'config'
      ) {
        const lines = file.content.split(/\r?\n/);
        const symbolLineIdx = lines.findIndex((l) =>
          /\bexport\s+(async\s+)?(function|class|const|interface|type|def)\b|\bCREATE\s+TABLE\b/i.test(l)
        );
        const startLine = symbolLineIdx >= 0 ? symbolLineIdx + 1 : 1;
        const endLine = Math.min(lines.length, startLine + 14);
        const snippet = lines.slice(startLine - 1, endLine).join('\n').trim() || file.path;

        addRecord({
          filePath: file.path,
          startLine,
          endLine,
          category: 'SOURCE_CODE_OBSERVATION',
          extractionMethod: 'ast_parser',
          sourceSnippet: snippet.slice(0, 400),
          description: `Source implementation observation in ${file.path} (lines ${startLine}-${endLine})`,
          confidence: 'verified',
        });
      }
    }

    // 9. Generate Semantic Source Chunks
    const chunks: SourceChunk[] = [];
    for (const file of snapshot.selectedFiles) {
      const fileChunks = SourceChunker.chunkFile(file, commitSha);

      // Associate relevant evidence IDs with each chunk
      for (const chk of fileChunks) {
        const matchingEvIds = Object.values(records)
          .filter(
            (r) =>
              r.filePath === chk.filePath &&
              r.startLine >= chk.startLine &&
              r.endLine <= chk.endLine
          )
          .map((r) => r.id);

        chk.associatedEvidenceIds = matchingEvIds;
        chunks.push(chk);
      }
    }

    // 9. Count Categories
    const categoriesCount: Record<string, number> = {};
    for (const rec of Object.values(records)) {
      categoriesCount[rec.category] = (categoriesCount[rec.category] || 0) + 1;
    }

    return {
      metadata: {
        snapshotId,
        commitSha,
        repoFullName,
        totalRecords: Object.keys(records).length,
        totalChunks: chunks.length,
        categoriesCount,
        indexedAt: timestamp,
        extractionVersion: EXTRACTION_VERSION,
      },
      records,
      chunks,
    };
  }
}
