export async function withDialog<TDialog extends HTMLElement, TResult>(
  dialog: TDialog,
  use: (dialog: TDialog) => Promise<TResult>
): Promise<TResult> {
  (document.querySelector("jolly-scope") ?? document.body).append(dialog);
  try {
    return await use(dialog);
  }
  finally {
    dialog.remove();
  }
}
