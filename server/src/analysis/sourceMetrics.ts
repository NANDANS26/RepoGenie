/**
 * Source Code Metrics Calculator
 * Computes exact physical lines, blank lines, and non-empty lines from actual source files.
 * Explicitly replaces repo-size estimation heuristics.
 */

import type { SelectedSourceFile } from '../github/types.ts';
import type { SourceMetrics } from './types.ts';

const LANGUAGE_EXTENSION_MAP: Record<string, string> = {
  '.ts': 'TypeScript',
  '.tsx': 'TypeScript (React)',
  '.js': 'JavaScript',
  '.jsx': 'JavaScript (React)',
  '.mjs': 'JavaScript',
  '.cjs': 'JavaScript',
  '.py': 'Python',
  '.go': 'Go',
  '.rs': 'Rust',
  '.java': 'Java',
  '.c': 'C',
  '.cpp': 'C++',
  '.h': 'C/C++ Header',
  '.hpp': 'C++ Header',
  '.cs': 'C#',
  '.php': 'PHP',
  '.rb': 'Ruby',
  '.swift': 'Swift',
  '.kt': 'Kotlin',
  '.sql': 'SQL',
  '.html': 'HTML',
  '.css': 'CSS',
  '.scss': 'SCSS',
  '.json': 'JSON',
  '.yaml': 'YAML',
  '.yml': 'YAML',
  '.md': 'Markdown',
};

export class SourceMetricsCalculator {
  static calculate(selectedFiles: SelectedSourceFile[]): SourceMetrics {
    let physicalLines = 0;
    let nonEmptyLines = 0;
    let blankLines = 0;
    let commentLines = 0;
    let totalSourceBytes = 0;

    const filesByLanguage: Record<string, number> = {};
    const linesByLanguage: Record<string, number> = {};

    for (const file of selectedFiles) {
      totalSourceBytes += file.size;

      // Determine language
      const dotIndex = file.path.lastIndexOf('.');
      const ext = dotIndex !== -1 ? file.path.slice(dotIndex).toLowerCase() : '';
      const language = LANGUAGE_EXTENSION_MAP[ext] || 'Other';

      filesByLanguage[language] = (filesByLanguage[language] || 0) + 1;

      const lines = file.content.split(/\r?\n/);
      const fileLineCount = lines.length;
      physicalLines += fileLineCount;
      linesByLanguage[language] = (linesByLanguage[language] || 0) + fileLineCount;

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) {
          blankLines++;
        } else {
          nonEmptyLines++;
          if (
            trimmed.startsWith('//') ||
            trimmed.startsWith('/*') ||
            trimmed.startsWith('*') ||
            trimmed.startsWith('#') ||
            trimmed.startsWith('<!--')
          ) {
            commentLines++;
          }
        }
      }
    }

    return {
      totalFilesMeasured: selectedFiles.length,
      totalSourceBytes,
      physicalLines,
      nonEmptyLines,
      blankLines,
      commentLinesEstimated: commentLines,
      filesByLanguage,
      linesByLanguage,
      measurementMethodology:
        'Line metrics calculated by directly parsing selected text source files line-by-line; excludes binaries, vendor/dist folders, and unselected files.',
    };
  }
}
