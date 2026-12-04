import { Router } from "express";
export const r1 = Router();
r1.get("/v1/domain/1", (_req, res) => res.json({ ok: 1 }));
