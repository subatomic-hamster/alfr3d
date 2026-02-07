/**
 * Logger utility using console with colors for better debugging
 */

type LogLevel = 'info' | 'warn' | 'error' | 'debug';

class Logger {
  private colors = {
    info: '\x1b[36m',    // Cyan
    warn: '\x1b[33m',    // Yellow
    error: '\x1b[31m',   // Red
    debug: '\x1b[90m',   // Gray
    reset: '\x1b[0m',
  };

  private format(level: LogLevel, message: string, meta?: any): string {
    const timestamp = new Date().toISOString();
    const color = this.colors[level];
    const reset = this.colors.reset;
    
    let formatted = `${color}[${timestamp}] ${level.toUpperCase()}${reset}: ${message}`;
    
    if (meta) {
      formatted += `\n${color}${JSON.stringify(meta, null, 2)}${reset}`;
    }
    
    return formatted;
  }

  info(message: string, meta?: any): void {
    console.log(this.format('info', message, meta));
  }

  warn(message: string, meta?: any): void {
    console.warn(this.format('warn', message, meta));
  }

  error(message: string, meta?: any): void {
    console.error(this.format('error', message, meta));
  }

  debug(message: string, meta?: any): void {
    if (process.env.NODE_ENV === 'development') {
      console.debug(this.format('debug', message, meta));
    }
  }
}

const logger = new Logger();

export default logger;
