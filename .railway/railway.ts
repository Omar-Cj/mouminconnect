import { defineRailway, github, project, service, volume } from "railway/iac";

// Railway infrastructure for the `web` service (Flask API + built React site).
// Preview with `railway config plan`, apply with `railway config apply`.
// The MySQL database and all variables (DATABASE_URL, SECRET_KEY, ...) are
// managed in Railway, not here, so no secrets live in the repo.
export const partial = "web";

export default defineRailway(() => {
  // Uploaded photos and documents (UPLOAD_DIR=/data/uploads).
  const uploads = volume("web-volume", { region: "ams", sizeMB: 5000 });

  const web = service("web", {
    source: github("Omar-Cj/mouminconnect"),
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    preDeploy: "flask db upgrade",
    healthcheck: "/api/health",
    healthcheckTimeout: 120,
    replicas: { ams: 1 },
    volumeMounts: { "/data": uploads },
  });

  return project("mouminconnect", {
    variables: { managed: false },
    resources: [web, uploads],
  });
});
