# Contributing to AURA Health 2.0

Thank you for your interest in contributing to AURA Health!

## 1. Development Workflow

1. Fork the repository and create your feature branch from `master`.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run test suites locally before submitting changes:
   ```bash
   npm test
   npm run lint
   npm run build
   ```
4. Submit a Pull Request with a clear description of your changes and test coverage.

---

## 2. Coding Guidelines

- **Clinical Safety Rules:** Never modify `src/lib/clinicalSafety.ts` without including corresponding unit tests verifying that prescription omissions and medical classification boundaries are preserved.
- **Security Boundaries:** Never commit secrets, API keys, or private JWTs. Use environment variables defined in `.env.example`.
- **Synthetic Data Standard:** Use synthetic health records only (e.g. Rao family baseline). Real patient data is strictly prohibited.
- **Commit Messages:** Follow conventional commits: `feat:`, `fix:`, `docs:`, `test:`, `refactor:`.
