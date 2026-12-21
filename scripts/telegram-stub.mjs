// Stands in for api.telegram.org in scripts/backup-smoke.sh: prints each message text to stdout.
import { createServer } from 'node:http';

createServer((req, res) => {
  let body = '';
  req.on('data', (chunk) => (body += chunk));
  req.on('end', () => {
    console.log(JSON.parse(body).text);
    res.end('{"ok":true}');
  });
}).listen(Number(process.argv[2]), '127.0.0.1');
