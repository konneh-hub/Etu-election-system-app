export function AuthFormLoading({ message }: { message: string }) {
  return (
    <section className="content-section auth-section" aria-busy="true">
      <div className="container auth-container">
        <div className="prose-panel auth-panel">
          <p className="form-help" role="status">{message}</p>
        </div>
      </div>
    </section>
  );
}
