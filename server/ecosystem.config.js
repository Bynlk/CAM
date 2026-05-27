module.exports = {
  apps: [{
    name: 'cam-server',
    script: 'src/app.js',
    cwd: __dirname,
    env: {
      NODE_ENV: 'production',
      CAM_PORT: 3000,
    },
    max_memory_restart: '256M',
    log_date_format: 'YYYY-MM-DD HH:mm:ss',
    error_file: 'logs/error.log',
    out_file: 'logs/cam.log',
    merge_logs: true,
    autorestart: true,
    watch: false,
    max_restarts: 10,
    restart_delay: 5000,
  }],
};
