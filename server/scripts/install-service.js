#!/usr/bin/env node

const Service = require('node-windows').Service;
const path = require('path');

const svc = new Service({
  name: 'CAM Server',
  description: 'Claude Agent Monitor relay service',
  script: path.join(__dirname, '..', 'src', 'app.js'),
  env: [
    { name: 'CAM_PORT', value: process.env.CAM_PORT || '3000' },
    { name: 'CAM_TOKEN', value: process.env.CAM_TOKEN || '' },
    { name: 'NODE_ENV', value: 'production' },
  ],
  nodeOptions: [],
  workingDirectory: path.join(__dirname, '..'),
});

svc.on('install', () => {
  console.log('CAM Server installed as Windows service');
  svc.start();
});

svc.on('start', () => {
  console.log('CAM Server service started');
});

svc.on('error', (err) => {
  console.error('Service error:', err);
});

if (process.argv.includes('--uninstall')) {
  svc.on('uninstall', () => {
    console.log('CAM Server service uninstalled');
  });
  svc.uninstall();
} else {
  svc.install();
}
