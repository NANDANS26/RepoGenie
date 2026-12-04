import { Router } from "express";
export const r12 = Router();
r12.get("/v1/domain/12", (_req, res) => res.json({ ok: 12 }));
