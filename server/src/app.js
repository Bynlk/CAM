const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const healthRouter = require('./routes/health');

const app = express();

app.use(helmet());
app.use(cors());
app.use(morgan('short'));
app.use(express.json({ limit: '1mb' }));

app.use('/', healthRouter);

const PORT = process.env.CAM_PORT || 3000;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`CAM server listening on port ${PORT}`);
  });
}

module.exports = app;
