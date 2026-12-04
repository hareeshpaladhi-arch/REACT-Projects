# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## Database migrations

Apply the migrations in order before deploying the backend:

```sh
mysql -h <DB_HOST> -u <DB_USER> -p <DB_NAME> < backend/migrations/20261201_add_must_change_password.sql
mysql -h <DB_HOST> -u <DB_USER> -p <DB_NAME> < backend/migrations/20261201_create_notifications.sql
mysql -h <DB_HOST> -u <DB_USER> -p <DB_NAME> < backend/migrations/20261204_add_profile_image.sql
mysql -h <DB_HOST> -u <DB_USER> -p <DB_NAME> < backend/migrations/20261205_add_leave_document_data.sql
mysql -h <DB_HOST> -u <DB_USER> -p <DB_NAME> < backend/migrations/20261206_create_employee_sessions.sql
```

The first migration adds the `must_change_password` flag used to require
temporary passwords to be changed before accessing the application. The second
creates the notification table used for leave submission and decision alerts.
The later migrations add profile images, persisted leave documents, and
revocable employee sign-in sessions.
Deploying server-managed sessions requires users to sign in again because
tokens created before the session migration cannot be revoked individually.

## Security configuration

Set a unique `JWT_SECRET` of at least 32 bytes in `backend/.env` for local
development and in the deployment environment for production. Generate a
high-entropy value with:

```sh
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Never commit the secret. Production startup is rejected when it is missing or
too short; rotating it invalidates existing login tokens. Login and password
endpoints are rate limited, and the in-process limiter is per server instance.
Use a shared rate-limit store if deploying multiple backend instances and a
global limit is required.

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
