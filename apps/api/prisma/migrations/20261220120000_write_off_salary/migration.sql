-- Goods taken by an employee against their salary (a manual write-off reason).
ALTER TYPE "WriteOffReason" ADD VALUE IF NOT EXISTS 'SALARY';
