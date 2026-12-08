const http = require('node:http');
const port = Number(process.env.PORT || 3001);

const request = http.request({
  hostname: '127.0.0.1',
  port,
  path: '/api/reset',
  method: 'POST',
}, (response) => {
  let body = '';
  response.on('data', (chunk) => { body += chunk; });
  response.on('end', () => {
    if (response.statusCode === 200) {
      const result = JSON.parse(body);
      if (!result.ok) {
        console.error('Reset failed: the lab did not confirm the reset.');
        process.exitCode = 1;
        return;
      }
      console.log(
        `Reset complete: ${result.registeredAccountsCleared ? 'registered accounts cleared; ' : ''}` +
        `${result.demoAccountsRetained ? 'demo accounts retained; ' : ''}` +
        `${result.sessionsInvalidated ? 'sessions invalidated; ' : ''}activity log cleared.`
      );
    } else {
      console.error(`Reset failed: server returned HTTP ${response.statusCode}.`);
      process.exitCode = 1;
    }
  });
});

request.on('error', (error) => {
  console.error(`Reset failed: start the lab server first. ${error.message}`);
  process.exitCode = 1;
});

request.end();
