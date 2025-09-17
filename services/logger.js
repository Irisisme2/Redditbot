import fs from 'fs';
import path from 'path';
import { createLogger, format, transports } from 'winston';

function initializeLogger() {
  const logsDir = 'logs';
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir);
  }

  const logFilename = path.join(
    logsDir,
    `reddit_bot_${new Date().toISOString().replace(/[:.]/g, '-')}.log`
  );

  const logger = createLogger({
    level: 'info',
    format: format.combine(
      format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
      format.printf(({ timestamp, level, message }) => `${timestamp} - ${level.toUpperCase()} - ${message}`)
    ),
    transports: [
      new transports.File({ filename: logFilename, level: 'info' }),
      new transports.Console({ level: 'info' }),
    ],
  });

  logger.info(`Started logging to ${logFilename}`);
  return logger;
}

// eksport domyślny
const logger = initializeLogger();
export default logger;
