import { Router } from "express";
export const r9 = Router();
r9.get("/v1/domain/9", (_req, res) => res.json({ ok: 9 }));
