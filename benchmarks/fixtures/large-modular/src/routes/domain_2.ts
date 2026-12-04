import { Router } from "express";
export const r2 = Router();
r2.get("/v1/domain/2", (_req, res) => res.json({ ok: 2 }));
