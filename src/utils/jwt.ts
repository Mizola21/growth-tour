import jwt, { type JwtPayload, type SignOptions } from 'jsonwebtoken';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  roleSlug: string;
}

export interface DecodedAccessToken extends Omit<JwtPayload, 'sub'>, AccessTokenPayload {}

const getJwtSecret = (): string => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not defined in environment variables');
  }
  return secret;
};

export const signAccessToken = (payload: AccessTokenPayload): string => {
  const secret = getJwtSecret();
  const expiresIn = (process.env.JWT_EXPIRES_IN || '7d') as SignOptions['expiresIn'];

  return jwt.sign(payload, secret, { expiresIn });
};

export const verifyAccessToken = (token: string): DecodedAccessToken => {
  const secret = getJwtSecret();
  const decoded = jwt.verify(token, secret);

  if (typeof decoded === 'string' || !decoded.sub) {
    throw new Error('Invalid token payload');
  }

  return decoded as DecodedAccessToken;
};
