/**
 * Secret Detection and Data Protection Scanner
 * Prevents transmitting credentials, private keys, or tokens to the LLM or storing them in outputs.
 */

// Patterns matching sensitive file paths that must NEVER be read or analyzed
const SENSITIVE_PATH_PATTERNS = [
  /^\.env(\..+)?$/i,
  /(^|\/)\.env(\..+)?$/i,
  /\.(pem|key|p12|pfx|pkcs12|asc)$/i,
  /(^|\/)id_rsa(\..+)?$/i,
  /(^|\/)id_dsa(\..+)?$/i,
  /(^|\/)id_ecdsa(\..+)?$/i,
  /(^|\/)id_ed25519(\..+)?$/i,
  /(^|\/)service[-_]?account.*\.json$/i,
  /(^|\/)credentials\.json$/i,
  /(^|\/)client_secrets.*\.json$/i,
  /\.keystore$/i,
  /\.jks$/i,
  /(^|\/)\.npmrc$/i,
  /(^|\/)\.pypirc$/i,
  /(^|\/)terraform\.tfvars$/i,
  /(^|\/)\.aws\/credentials$/i,
];

// Regex patterns to detect embedded secret tokens in textual content
const SECRET_TOKEN_PATTERNS: Array<{ name: string; regex: RegExp }> = [
  { name: 'GitHub Personal Access Token', regex: /gh[pousr]_[A-Za-z0-9_]{36,255}/g },
  { name: 'Generic API Key Assignment', regex: /(api[_-]?key|secret[_-]?key|auth[_-]?token|access[_-]?token|client[_-]?secret)\s*[:=]\s*["']([A-Za-z0-9_\-.~+]{16,128})["']/gi },
  { name: 'OpenAI API Key', regex: /sk-[A-Za-z0-9]{32,64}/g },
  { name: 'Google API Key', regex: /AIza[0-9A-Za-z\-_]{35}/g },
  { name: 'AWS Access Key ID', regex: /AKIA[0-9A-Z]{16}/g },
  { name: 'Database Connection URI Password', regex: /\b(postgres(?:ql)?|mongodb(?:\+srv)?|mysql|redis):\/\/[^:\s"']+:([^@\s"']+)@/gi },
  { name: 'Private Key Block', regex: /-----BEGIN\s+([A-Z0-9_-]+\s+)?PRIVATE\s+KEY-----[\s\S]+?-----END\s+([A-Z0-9_-]+\s+)?PRIVATE\s+KEY-----/gi },
];

export interface SecretScanResult {
  hasSecret: boolean;
  redactedContent: string;
  redactionsCount: number;
  detectedTypes: string[];
}

export class SecretScanner {
  /**
   * Check if a file path is classified as a sensitive secret file that should be skipped.
   */
  static isSensitivePath(filePath: string): boolean {
    const normalized = filePath.replace(/\\/g, '/').trim();
    return SENSITIVE_PATH_PATTERNS.some((pattern) => pattern.test(normalized));
  }

  /**
   * Scan textual content and redact any discovered secret credentials.
   */
  static scanAndRedact(content: string): SecretScanResult {
    let redacted = content;
    let redactionsCount = 0;
    const detectedTypes: string[] = [];

    for (const { name, regex } of SECRET_TOKEN_PATTERNS) {
      regex.lastIndex = 0;
      if (regex.test(redacted)) {
        regex.lastIndex = 0;
        detectedTypes.push(name);
        redacted = redacted.replace(regex, (match) => {
          redactionsCount++;
          // Preserve URI scheme/user while redacting password
          if (match.includes('://') && match.includes('@')) {
            return match.replace(/:\/\/([^:\s"']+):([^@\s"']+)@/, `://$1:[REDACTED_SECRET:${name}]@`);
          }
          // For key-value assignments, preserve the key but mask the secret value
          if (match.includes('=') || match.includes(':')) {
            const separator = match.includes('=') ? '=' : ':';
            const parts = match.split(separator);
            return `${parts[0]}${separator} "[REDACTED_SECRET:${name}]"`;
          }
          return `[REDACTED_SECRET:${name}]`;
        });
      }
    }

    return {
      hasSecret: redactionsCount > 0,
      redactedContent: redacted,
      redactionsCount,
      detectedTypes,
    };
  }
}
