require('dotenv').config();
const express = require('express');
const path = require('path');
const { initDb } = require('./db/database');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

initDb().then(() => {
  app.use('/api/cases', require('./routes/cases'));
  app.use('/api/cases', require('./routes/answers'));
  app.use('/api/self-discovery', require('./routes/self-discovery'));

  app.listen(PORT, () => {
    console.log(`Dossier running at http://localhost:${PORT}`);
  });
}).catch(err => {
  console.error('Failed to initialize database:', err);
  process.exit(1);
});
