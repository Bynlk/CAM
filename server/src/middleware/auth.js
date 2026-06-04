function authMiddleware(req, res, next) {
  const token = process.env.CAM_TOKEN;
  if (!token) {
    return res.status(500).json({ error: 'Server misconfigured: no auth token' });
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  }

  const provided = authHeader.slice(7);
  if (provided !== token) {
    return res.status(403).json({ error: 'Invalid token' });
  }

  next();
}

module.exports = { authMiddleware };
