import { randomUUID } from "node:crypto";
export const enqueue = (queue, input) => { const existing = queue.find((item) => item.userId === input.userId && item.key === input.key && item.status === "pending"); const operation = existing ?? { id: randomUUID(), userId: input.userId, key: input.key, action: input.action, payload: input.payload, createdAt: new Date().toISOString(), attempts: 0, status: "pending" }; operation.action = input.action; operation.payload = input.payload; if (!existing)
    queue.push(operation); return operation; };
export const resolveConflict = (local, remote) => Date.parse(local.updatedAt) >= Date.parse(remote.updatedAt) ? local : remote;
export async function processQueue(queue, sender) { for (const operation of queue.filter((item) => item.status === "pending" || item.status === "failed")) {
    operation.attempts += 1;
    try {
        await sender(operation);
        operation.status = "synced";
        operation.syncedAt = new Date().toISOString();
        delete operation.lastError;
    }
    catch (error) {
        operation.status = "failed";
        operation.lastError = error instanceof Error ? error.message : "Sync failed";
    }
} return queue; }
