import jwt from 'jsonwebtoken';
import config from '../config';
import { generateRefreshToken, hashToken } from '../auth/tokens';

const secret = () => process.env.PLATFORM_JWT_SECRET || config.jwt.secret;
export const platformToken = (sub: string, sid: string) => jwt.sign({ sub, sid }, secret(), { algorithm: 'HS256', audience: 'paymeo-platform', issuer: 'paymeo-api', expiresIn: '15m' });
export const verifyPlatformToken = (token: string) => jwt.verify(token, secret(), { algorithms: ['HS256'], audience: 'paymeo-platform', issuer: 'paymeo-api' }) as jwt.JwtPayload;
export { generateRefreshToken, hashToken };
export const platformAbsoluteMs = 8 * 60 * 60 * 1000;
export const platformIdleMs = 30 * 60 * 1000;
