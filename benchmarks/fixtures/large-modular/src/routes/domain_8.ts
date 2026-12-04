import { Router } from "express";
export const r8 = Router();
r8.get("/v1/domain/8", (_req, res) => res.json({ ok: 8 }));
