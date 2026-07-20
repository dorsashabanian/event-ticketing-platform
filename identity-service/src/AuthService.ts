import { v4 as uuid } from "uuid";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import {
  User,
  Role,
  AuthTokenPayload,
  EmailAlreadyRegisteredError,
  InvalidCredentialsError,
} from "./types";


 //In-memory user store — swap for a Postgres/users table repository
class UserRepository {
  private byId = new Map<string, User>();
  private byEmail = new Map<string, User>();

  async save(user: User): Promise<void> {
    this.byId.set(user.id, user);
    this.byEmail.set(user.email.toLowerCase(), user);
  }

  async findByEmail(email: string): Promise<User | undefined> {
    return this.byEmail.get(email.toLowerCase());
  }

  async findById(id: string): Promise<User | undefined> {
    return this.byId.get(id);
  }
}

export interface AuthTokens {
  accessToken: string;
  expiresInSeconds: number;
}

/*
Centralized Identity and Access Control
Issues short-lived JWTs; a refresh-token flow is intentionally left as a
TODO for the next iteration to keep this skeleton focused.
*/
export class AuthService {
  private repository = new UserRepository();
  private readonly ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes

  constructor(private jwtSecret: string) {}

  async register(email: string, password: string, role: Role = "BUYER"): Promise<User> {
    const existing = await this.repository.findByEmail(email);
    if (existing) throw new EmailAlreadyRegisteredError(email);

    const passwordHash = await bcrypt.hash(password, 10);
    const user: User = {
      id: uuid(),
      email,
      passwordHash,
      role,
      createdAt: Date.now(),
    };
    await this.repository.save(user);
    return user;
  }

  async login(email: string, password: string): Promise<AuthTokens> {
    const user = await this.repository.findByEmail(email);
    if (!user) throw new InvalidCredentialsError();

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) throw new InvalidCredentialsError();

    return this.issueToken(user);
  }

  issueToken(user: User): AuthTokens {
    const payload: AuthTokenPayload = { sub: user.id, email: user.email, role: user.role };
    const accessToken = jwt.sign(payload, this.jwtSecret, {
      expiresIn: this.ACCESS_TOKEN_TTL_SECONDS,
    });
    return { accessToken, expiresInSeconds: this.ACCESS_TOKEN_TTL_SECONDS };
  }

  verifyToken(token: string): AuthTokenPayload {
    return jwt.verify(token, this.jwtSecret) as AuthTokenPayload;
  }
}
