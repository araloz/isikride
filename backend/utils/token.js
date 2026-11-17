import jwt from "jsonwebtoken";
import { config } from "../config.js";

export function createToken(user) {
    return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, {
        expiresIn: "7d",
    });
}

export function verifyToken(token){
    return jwt.verify(token, config.jwtSecret);
}