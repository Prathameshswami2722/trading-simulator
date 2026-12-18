import jwt from 'jsonwebtoken';

export function verifyIdentity(token) {
  const claims = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  if (!/^[a-f\d]{24}$/i.test(claims?.userId ?? '') || !Number.isSafeInteger(claims.exp)) {
    throw new Error('Invalid identity');
  }
  return claims;
}

export function authMiddleware(req, res, next) {
  const token = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1];
  try {
    req.userId = verifyIdentity(token).userId;
  } catch {
    return res.status(401).json({ message: 'Invalid or expired session' });
  }
  next();
}
