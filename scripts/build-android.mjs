import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const mode = process.argv[2] === 'release' ? 'release' : 'debug';
const androidDir = path.resolve(import.meta.dirname, '../android');

if (!fs.existsSync(androidDir)) {
  console.error('android/ folder not found. Run `npx cap add android` first.');
  process.exit(1);
}

const isWin = process.platform === 'win32';
const gradlew = path.join(androidDir, isWin ? 'gradlew.bat' : 'gradlew');

// Ensure JDK 17 is prioritized when JAVA_HOME is set (avoids mismatch with Java 26 on system PATH)
const env = { ...process.env };
if (env.JAVA_HOME && fs.existsSync(path.join(env.JAVA_HOME, 'bin'))) {
  env.PATH = `${path.join(env.JAVA_HOME, 'bin')}${path.delimiter}${env.PATH ?? ''}`;
}

const task = mode === 'release' ? 'bundleRelease' : 'assembleDebug';
console.log(`Running Gradle task ${task} in ${androidDir}...`);

if (isWin) {
  execFileSync('cmd.exe', ['/d', '/s', '/c', `${gradlew} ${task} --no-daemon`], {
    cwd: androidDir,
    env,
    stdio: 'inherit',
  });
} else {
  execFileSync(gradlew, [task, '--no-daemon'], {
    cwd: androidDir,
    env,
    stdio: 'inherit',
  });
}
