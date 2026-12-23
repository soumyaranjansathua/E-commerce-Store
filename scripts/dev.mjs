import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'cmd.exe' : 'npm';

const children = [
  spawn(npmCmd, isWin ? ['/c', 'npm', '--prefix', 'server', 'run', 'dev'] : ['--prefix', 'server', 'run', 'dev'], {
    stdio: 'inherit',
  }),
  spawn(npmCmd, isWin ? ['/c', 'npm', '--prefix', 'client', 'run', 'dev'] : ['--prefix', 'client', 'run', 'dev'], {
    stdio: 'inherit',
  }),
];

let stopping = false;

function stop() {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode !== null || child.killed) continue;
    if (isWin && child.pid) {
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      child.kill('SIGTERM');
    }
  }
}

process.on('SIGINT', stop);
process.on('SIGTERM', stop);

for (const child of children) {
  child.on('error', (error) => {
    console.error(`Could not start a development process: ${error.message}`);
    stop();
    process.exitCode = 1;
  });
  child.on('exit', (code, signal) => {
    if (stopping) return;
    if (signal || code) {
      stop();
      process.exitCode = code || 1;
    }
  });
}
