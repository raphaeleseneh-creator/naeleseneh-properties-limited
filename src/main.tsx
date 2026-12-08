import { ConvexAuthProvider } from '@convex-dev/auth/react';
import { ConvexReactClient } from 'convex/react';
import { createRoot } from 'react-dom/client';
import { api } from '../convex/_generated/api';
import App from './App.tsx';
import './index.css';

const convexUrl = import.meta.env.VITE_CONVEX_URL;

if (!convexUrl) {
  throw new Error('VITE_CONVEX_URL is missing. Add the Convex Cloud URL to .env.local.');
}

const convex = new ConvexReactClient(convexUrl);

createRoot(document.getElementById('root')!).render(
  <ConvexAuthProvider
    client={convex}
    api={{
      refreshSession: api.auth.refreshSession,
      signOut: api.auth.signOut,
      isAuthenticated: api.auth.isAuthenticated,
    }}
  >
    <App />
  </ConvexAuthProvider>
);
