import { execSync } from 'node:child_process';

/** The release tests always check a fresh production build. */
export default function build(): void {
  execSync('npm run build', { stdio: 'inherit' });
}
