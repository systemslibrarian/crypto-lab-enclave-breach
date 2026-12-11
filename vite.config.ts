import { defineConfig, configDefaults } from 'vitest/config';
import pyodideAssets from 'crypto-lab-hidden-bit/vite-pyodide';
import pythonKit from 'crypto-lab-hidden-bit/vite-python-kit';

// base must match the GitHub Pages project subpath: https://<user>.github.io/crypto-lab-enclave-breach/
export default defineConfig({
  base: '/crypto-lab-enclave-breach/',
  plugins: [
    pyodideAssets(),
    pythonKit({ fileName: 'enclave-breach-python-kit.zip', prefix: 'enclave-breach-python-kit' }),
  ],
  build: {
    sourcemap: true,
    rollupOptions: { input: { index: 'index.html' } },
  },
  test: {
    // Colocated unit tests only; keep Playwright specs in e2e/ out of the Vitest run.
    include: ['src/**/*.test.ts'],
    exclude: [...configDefaults.exclude, 'e2e/**'],
  },
});
