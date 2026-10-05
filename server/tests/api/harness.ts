import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { QueryTypes } from "sequelize";
import app from "../../src/app";
import { sequelize } from "../../src/database";
import { seedDemo } from "../../src/database/demoSeed";
import { StudentProfile } from "../../src/database/models";

// The real app on a random port against the test project, with John and Jane re-seeded.
export async function startApi() {
  const users = await sequelize.query<{ id: string; email: string }>(
    "SELECT id, email FROM auth.users WHERE email IN ('john.doe@example.com', 'jane.doe@example.com')",
    { type: QueryTypes.SELECT }
  );
  const idOf = (email: string) => {
    const user = users.find((row) => row.email === email);
    if (!user) throw new Error(`Create ${email} in the test project's Authentication dashboard.`);
    return user.id;
  };
  const johnId = idOf("john.doe@example.com");
  const janeId = idOf("jane.doe@example.com");
  const removeDemo = () => StudentProfile.destroy({ where: { id: [johnId, janeId] } });
  await removeDemo();
  await seedDemo();

  const server = await new Promise<Server>((resolve) => {
    const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  return {
    johnId,
    janeId,
    /** Sends a request, signed in as `as` (a user ID) when given. */
    request: (path: string, options: { method?: string; body?: unknown; as?: string } = {}) =>
      fetch(baseUrl + path, {
        method: options.method ?? "GET",
        headers: {
          "content-type": "application/json",
          ...(options.as && { authorization: `Bearer test:${options.as}` }),
        },
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
      }),
    stop: async () => {
      await new Promise((resolve) => server.close(resolve));
      await removeDemo();
      await sequelize.close();
    },
  };
}

export type Api = Awaited<ReturnType<typeof startApi>>;
