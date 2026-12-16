import { build } from 'esbuild'
import { rmSync, mkdirSync, cpSync, writeFileSync, copyFileSync } from 'node:fs'
const dir = '.vercel/portfolio'
// Regenerate only the dedicated build outputs. Never copy local account or data files.
for (const sub of ['web', 'api']) rmSync(dir + '/' + sub, { recursive: true, force: true })
mkdirSync(dir + '/api', { recursive: true })
mkdirSync(dir + '/.vercel', { recursive: true })
for (const file of ['package.json', 'package-lock.json', '.vercel/project.json'])
  copyFileSync(file, dir + '/' + file)
cpSync('dist', dir + '/web', { recursive: true })
await build({
  entryPoints: ['server/cloud.ts'],
  bundle: true,
  packages: 'external',
  platform: 'node',
  format: 'esm',
  target: 'node24',
  outfile: dir + '/api/handler.mjs',
})
writeFileSync(
  dir + '/vercel.json',
  JSON.stringify(
    {
      framework: null,
      buildCommand: 'node -e "console.log(\'Prebuilt PeoplePay360\')"',
      outputDirectory: 'web',
      installCommand: 'npm ci --omit=dev',
      functions: {
        'api/handler.mjs': { maxDuration: 60, includeFiles: 'node_modules/pdfkit/js/data/**' },
      },
      rewrites: [{ source: '/api/:route', destination: '/api/handler?route=:route' }],
      crons: [{ path: '/api/backup', schedule: '15 3 * * *' }],
      headers: [
        {
          source: '/(.*)',
          headers: [
            { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
            { key: 'X-Frame-Options', value: 'DENY' },
            { key: 'Referrer-Policy', value: 'no-referrer' },
            { key: 'X-Content-Type-Options', value: 'nosniff' },
            {
              key: 'Content-Security-Policy',
              value:
                "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
            },
          ],
        },
      ],
    },
    null,
    2,
  ),
)
