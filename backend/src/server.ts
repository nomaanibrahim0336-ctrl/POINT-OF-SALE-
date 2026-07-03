import * as dotenv from "dotenv";
dotenv.config();

import Fastify from "fastify";
import cors from "@fastify/cors";
import authPlugin from "./plugins/auth";
import authRoutes from "./routes/auth";
import organizationRoutes from "./routes/organizations";
import userRoutes from "./routes/users";
import customerRoutes from "./routes/customers";
import productRoutes from "./routes/products";
import orderRoutes from "./routes/orders";
import modifierRoutes from "./routes/modifiers";
import reportRoutes from "./routes/reports";
import discountCodeRoutes from "./routes/discountCodes";
import receiptRoutes from "./routes/receipts";
import tableRoutes from "./routes/tables";
import appointmentRoutes from "./routes/appointments";
import workOrderRoutes from "./routes/workOrders";
import { HttpError, errorBody } from "./utils/http";

const fastify = Fastify({ logger: true });

fastify.setErrorHandler((error, _request, reply) => {
  if (error instanceof HttpError) {
    reply.status(error.statusCode).send(errorBody(error.code, error.message));
    return;
  }
  fastify.log.error(error);
  reply.status(500).send(errorBody("internal_error", "An unexpected error occurred"));
});

async function main() {
  await fastify.register(cors, { origin: true });
  await fastify.register(authPlugin);

  await fastify.register(authRoutes);
  await fastify.register(organizationRoutes);
  await fastify.register(userRoutes);
  await fastify.register(customerRoutes);
  await fastify.register(productRoutes);
  await fastify.register(orderRoutes);
  await fastify.register(modifierRoutes);
  await fastify.register(reportRoutes);
  await fastify.register(discountCodeRoutes);
  await fastify.register(receiptRoutes);
  await fastify.register(tableRoutes);
  await fastify.register(appointmentRoutes);
  await fastify.register(workOrderRoutes);

  fastify.get("/health", async () => ({ status: "ok" }));

  const port = Number(process.env.PORT) || 3000;
  await fastify.listen({ port, host: "0.0.0.0" });
}

main().catch((err) => {
  fastify.log.error(err);
  process.exit(1);
});
