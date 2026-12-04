import { Router } from "express";
export const r7 = Router();
r7.get("/v1/domain/7", (_req, res) => res.json({ ok: 7 }));
