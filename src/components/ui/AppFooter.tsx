

export function AppFooter({ onDark = false }: { onDark?: boolean }) {
  return (
    <footer className={`app-footer${onDark ? ' app-footer-on-dark' : ''}`}>
      <strong>ActivEra</strong> <span>© 2026 All rights reserved.</span>
    </footer>
  );
}
