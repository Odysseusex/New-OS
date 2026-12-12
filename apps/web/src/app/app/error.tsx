"use client";

// Whatever goes wrong in the customer app, the customer sees a Russian screen with a way out,
// never Next's English «Application error: a client-side exception…».
export default function ClubError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="aa-frame no-tabs" style={{ justifyContent: "center", gap: 16 }}>
      <div className="aa-error">Не получилось открыть приложение</div>
      <button
        type="button"
        className="aa-btn primary"
        onClick={() => {
          reset();
          window.location.reload();
        }}
      >
        Обновить
      </button>
    </main>
  );
}
