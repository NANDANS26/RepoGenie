/**
 * Intelligent Source Chunking Engine
 * Creates line-accurate, semantically bounded source chunks for retrieval and reasoning.
 */

import type { SelectedSourceFile } from '../github/types.ts';
import { EvidenceIdentity } from './identity.ts';
import type { SourceChunk } from './types.ts';

export interface ChunkingOptions {
  maxChunkLines?: number;
  overlapLines?: number;
  maxChunkChars?: number;
}

export class SourceChunker {
  /**
   * Chunk an inspected source file into deterministic, line-accurate SourceChunks.
   */
  static chunkFile(
    file: SelectedSourceFile,
    commitSha: string,
    options: ChunkingOptions = {}
  ): SourceChunk[] {
    const maxLines = options.maxChunkLines || 80;
    const overlap = options.overlapLines || 12;
    const maxChars = options.maxChunkChars || 3200; // ~800 tokens

    const lines = file.content.split(/\r?\n/);
    if (lines.length === 0) {
      return [];
    }

    const chunks: SourceChunk[] = [];
    const language = this.inferLanguage(file.path);

    // If file is short enough, create a single comprehensive chunk
    if (lines.length <= maxLines && file.content.length <= maxChars) {
      const contentHash = EvidenceIdentity.hashContent(file.content);
      const chunkId = EvidenceIdentity.generateChunkId({
        commitSha,
        filePath: file.path,
        startLine: 1,
        endLine: lines.length,
        contentHash,
      });

      return [
        {
          chunkId,
          filePath: file.path,
          commitSha,
          contentHash,
          startLine: 1,
          endLine: lines.length,
          symbolName: file.path.split('/').pop(),
          symbolType: file.category === 'config' ? 'config' : 'module',
          language,
          content: file.content,
          tokenEstimate: Math.ceil(file.content.length / 4),
          associatedEvidenceIds: [],
        },
      ];
    }

    // Identify candidate semantic symbol split points (functions, classes, exports)
    const symbolPoints = this.findSymbolDeclarations(lines);

    let startLine = 1;
    while (startLine <= lines.length) {
      let targetEndLine = Math.min(lines.length, startLine + maxLines - 1);

      // Attempt to align chunk boundary to a natural symbol boundary if near
      if (targetEndLine < lines.length) {
        const nextSymbol = symbolPoints.find(
          (sp) => sp.line > targetEndLine - 15 && sp.line <= targetEndLine + 15
        );
        if (nextSymbol && nextSymbol.line > startLine + 20) {
          targetEndLine = nextSymbol.line - 1;
        }
      }

      // Check character threshold
      let sliceText = lines.slice(startLine - 1, targetEndLine).join('\n');
      while (sliceText.length > maxChars && targetEndLine > startLine + 15) {
        targetEndLine -= 10;
        sliceText = lines.slice(startLine - 1, targetEndLine).join('\n');
      }

      const contentHash = EvidenceIdentity.hashContent(sliceText);
      const chunkId = EvidenceIdentity.generateChunkId({
        commitSha,
        filePath: file.path,
        startLine,
        endLine: targetEndLine,
        contentHash,
      });

      // Find predominant symbol in this chunk
      const activeSymbol = symbolPoints.find(
        (sp) => sp.line >= startLine && sp.line <= targetEndLine
      );

      chunks.push({
        chunkId,
        filePath: file.path,
        commitSha,
        contentHash,
        startLine,
        endLine: targetEndLine,
        symbolName: activeSymbol?.name,
        symbolType: activeSymbol?.type || 'general',
        language,
        content: sliceText,
        tokenEstimate: Math.ceil(sliceText.length / 4),
        associatedEvidenceIds: [],
      });

      if (targetEndLine >= lines.length) {
        break;
      }

      // Advance startLine with overlap
      startLine = Math.max(startLine + 1, targetEndLine - overlap + 1);
    }

    return chunks;
  }

  /**
   * Locate function, class, and export declarations for semantic boundary alignment.
   */
  private static findSymbolDeclarations(
    lines: string[]
  ): Array<{ line: number; name: string; type: SourceChunk['symbolType'] }> {
    const symbols: Array<{ line: number; name: string; type: SourceChunk['symbolType'] }> = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // Class declaration
      const classMatch = line.match(/\b(?:class|struct|interface|type)\s+([A-Za-z0-9_]+)/);
      if (classMatch) {
        symbols.push({ line: i + 1, name: classMatch[1], type: 'class' });
        continue;
      }

      // Function or method declaration
      const funcMatch = line.match(
        /\b(?:function|def|func|fn)\s+([A-Za-z0-9_]+)|\bconst\s+([A-Za-z0-9_]+)\s*=\s*(?:async\s*)?\(/
      );
      if (funcMatch) {
        symbols.push({ line: i + 1, name: funcMatch[1] || funcMatch[2], type: 'function' });
        continue;
      }

      // Route declaration
      const routeMatch = line.match(
        /\b(?:router|app|server)\.(?:get|post|put|delete|patch)\s*\(\s*['"`]([^'"`]+)/
      );
      if (routeMatch) {
        symbols.push({ line: i + 1, name: routeMatch[1], type: 'route' });
      }
    }

    return symbols;
  }

  private static inferLanguage(filePath: string): string {
    const ext = filePath.slice(filePath.lastIndexOf('.')).toLowerCase();
    switch (ext) {
      case '.ts':
      case '.tsx':
        return 'TypeScript';
      case '.js':
      case '.jsx':
      case '.mjs':
        return 'JavaScript';
      case '.py':
        return 'Python';
      case '.go':
        return 'Go';
      case '.rs':
        return 'Rust';
      case '.java':
        return 'Java';
      case '.json':
        return 'JSON';
      case '.md':
        return 'Markdown';
      case '.yaml':
      case '.yml':
        return 'YAML';
      default:
        return 'Plain Text';
    }
  }
}
