# Image set job: renders and sets the six-image set of products that don't have it yet (DevOps/k3s/mockups.yaml).
# Built from the repo root, since the script draws with the storefront's own renderer in src/.
FROM node:22-slim
WORKDIR /app/scripts/mockups
COPY scripts/mockups/package.json scripts/mockups/package-lock.json ./
RUN npm ci
COPY src /app/src
COPY scripts/mockups/*.ts ./
COPY scripts/mockups/set ./set
USER node
CMD ["node", "--import", "tsx", "set/missing.ts", "--limit", "20"]
