'use strict';

const http = require('node:http');

function createApp() {
  return (request, response) => {
    if (request.method !== 'GET') {
      response.writeHead(405, {
        Allow: 'GET',
        'Content-Type': 'application/json; charset=utf-8',
      });
      response.end(JSON.stringify({ error: 'Method not allowed' }));
      return;
    }

    const path = new URL(request.url, 'http://localhost').pathname;

    if (path === '/health') {
      response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify({ status: 'ok' }));
      return;
    }

    if (path === '/') {
      response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify({
        service: 'devops-jenkins-cicd',
        message: 'Jenkins and Docker CI/CD demonstration',
      }));
      return;
    }

    response.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ error: 'Not found' }));
  };
}

function start() {
  const port = Number(process.env.PORT || 3000);
  const server = http.createServer(createApp());

  server.listen(port, '0.0.0.0', () => {
    console.log(`Application listening on port ${port}`);
  });

  return server;
}

if (require.main === module) {
  start();
}

module.exports = { createApp };
