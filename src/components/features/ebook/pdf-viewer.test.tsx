import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import PdfViewer from './pdf-viewer';

const mocks = vi.hoisted(() => ({
  auth: {
    isLoaded: true,
    isSignedIn: true,
    user: {
      id: 'viewer-1',
      primaryEmailAddress: { emailAddress: 'reader@example.com' }
    }
  },
  fetch: vi.fn(),
  createUrl: vi.fn(),
  revokeUrl: vi.fn()
}));
vi.mock('@clerk/nextjs', () => ({ useUser: () => mocks.auth }));
vi.mock('react-pdf', async () => {
  const { useEffect } = await import('react');
  return {
    pdfjs: { GlobalWorkerOptions: {} },
    Document: ({
      children,
      onLoadSuccess
    }: {
      children: React.ReactNode;
      onLoadSuccess: (result: { numPages: number }) => void;
    }) => {
      useEffect(() => {
        onLoadSuccess({ numPages: 2 });
      }, [onLoadSuccess]);
      return <div>{children}</div>;
    },
    Page: ({ pageNumber }: { pageNumber: number }) => (
      <div>PDF page {pageNumber}</div>
    )
  };
});
beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth = {
    isLoaded: true,
    isSignedIn: true,
    user: {
      id: 'viewer-1',
      primaryEmailAddress: { emailAddress: 'reader@example.com' }
    }
  };
  vi.stubGlobal('fetch', mocks.fetch);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(URL, 'createObjectURL').mockImplementation(
    mocks.createUrl.mockReturnValue('blob:pdf')
  );
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(mocks.revokeUrl);
  mocks.fetch.mockResolvedValue({
    ok: true,
    headers: new Headers({ 'content-type': 'application/pdf' }),
    blob: async () => new Blob(['pdf'])
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('tiles the authenticated viewer email over every PDF page', async () => {
  const { container } = render(<PdfViewer ebookId="ebook-1" />);
  await screen.findByText('PDF page 1');
  const labels = container.querySelectorAll('svg pattern text');
  expect(labels).toHaveLength(1);
  labels.forEach((label) =>
    expect(label).toHaveTextContent('reader@example.com')
  );
  const patterns = Array.from(
    container.querySelectorAll('pattern'),
    (pattern) => pattern.id
  );
  expect(new Set(patterns).size).toBe(1);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled()
  );
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
  expect(await screen.findByText('PDF page 2')).toBeInTheDocument();
  expect(container.querySelector('svg pattern text')).toHaveTextContent(
    'reader@example.com'
  );
  expect(mocks.fetch).toHaveBeenCalledWith(
    '/api/ebooks/ebook-1',
    expect.objectContaining({ cache: 'no-store' })
  );
});

it('waits for authentication before requesting the PDF', () => {
  mocks.auth.isLoaded = false;
  render(<PdfViewer ebookId="ebook-1" />);
  expect(mocks.fetch).not.toHaveBeenCalled();
});

it('does not request a PDF without an authenticated email', async () => {
  mocks.auth.user.primaryEmailAddress.emailAddress = '';
  render(<PdfViewer ebookId="ebook-1" />);
  expect(
    await screen.findByText(/사용자 이메일을 확인할 수 없습니다/)
  ).toBeInTheDocument();
  expect(mocks.fetch).not.toHaveBeenCalled();
});

it('removes the document and email on sign-out and releases the PDF URL', async () => {
  const { rerender, container } = render(<PdfViewer ebookId="ebook-1" />);
  await screen.findByText('PDF page 1');
  mocks.auth.isSignedIn = false;
  rerender(<PdfViewer ebookId="ebook-1" />);
  await waitFor(() => expect(container.querySelector('svg')).toBeNull());
  expect(screen.queryByText('PDF page 2')).toBeNull();
  expect(screen.queryByText(/reader@example.com/)).toBeNull();
  expect(mocks.revokeUrl).toHaveBeenCalledWith('blob:pdf');
});

it('does not display a PDF when the access check is rejected', async () => {
  mocks.fetch.mockResolvedValue({
    ok: false,
    json: async () => ({ error: 'Purchase required' })
  });
  render(<PdfViewer ebookId="ebook-1" />);
  expect(await screen.findByText(/Purchase required/)).toBeInTheDocument();
  expect(screen.queryByText('PDF page 1')).toBeNull();
});

it('supports signed PDF URLs and page progress callbacks', async () => {
  mocks.fetch.mockResolvedValue({
    ok: true,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ url: 'https://storage.example.com/signed.pdf' })
  });
  const onPageChange = vi.fn();
  render(<PdfViewer ebookId="ebook-1" onPageChange={onPageChange} />);
  await screen.findByText('PDF page 1');
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled()
  );
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
  await waitFor(() => expect(onPageChange).toHaveBeenLastCalledWith(2, 2));
  expect(mocks.createUrl).not.toHaveBeenCalled();
});

it('opens the sample for signed-out readers with a PREVIEW watermark', async () => {
  mocks.auth = {
    isLoaded: true,
    isSignedIn: false,
    user: undefined as never
  };
  const { container } = render(<PdfViewer ebookId="ebook-1" mode="preview" />);
  await screen.findByText('PDF page 1');
  expect(mocks.fetch).toHaveBeenCalledWith(
    '/api/ebooks/ebook-1/preview',
    expect.objectContaining({ cache: 'no-store' })
  );
  expect(container.querySelector('svg pattern text')).toHaveTextContent(
    'PREVIEW'
  );
});

it('watermarks the sample with the email of a signed-in reader', async () => {
  const { container } = render(<PdfViewer ebookId="ebook-1" mode="preview" />);
  await screen.findByText('PDF page 1');
  expect(container.querySelector('svg pattern text')).toHaveTextContent(
    'reader@example.com'
  );
});

it('shows the end card after the last sample page and can restart', async () => {
  render(
    <PdfViewer
      ebookId="ebook-1"
      mode="preview"
      renderEndOfSample={(restart) => (
        <button type="button" onClick={restart}>
          End of sample
        </button>
      )}
    />
  );
  await screen.findByText('PDF page 1');
  const next = screen.getByRole('button', { name: 'Next page' });
  await waitFor(() => expect(next).toBeEnabled());
  fireEvent.click(next);
  await screen.findByText('PDF page 2');
  // Next stays enabled on the last page: it leads to the end card.
  expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
  fireEvent.click(await screen.findByRole('button', { name: 'End of sample' }));
  expect(await screen.findByText('PDF page 1')).toBeInTheDocument();
});

it('shows a sample error message when the sample cannot be loaded', async () => {
  mocks.fetch.mockResolvedValue({
    ok: false,
    json: async () => ({ error: 'Sample not found' })
  });
  render(<PdfViewer ebookId="ebook-1" mode="preview" />);
  expect(
    await screen.findByText("We couldn't load the sample. Please try again.")
  ).toBeInTheDocument();
});

it('blocks the print and save shortcuts while reading', async () => {
  render(<PdfViewer ebookId="ebook-1" />);
  await screen.findByText('PDF page 1');
  for (const key of ['p', 's']) {
    const event = new KeyboardEvent('keydown', {
      key,
      ctrlKey: true,
      cancelable: true
    });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  }
});

it('clamps saved progress and prevents navigation past the document bounds', async () => {
  render(<PdfViewer ebookId="ebook-1" initialPage={99} />);
  await screen.findByText('PDF page 2');
  expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
  await screen.findByText('PDF page 1');
  expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  expect(screen.getByText('PDF page 1')).toBeInTheDocument();
});

it('retries a failed PDF request and displays the recovered document', async () => {
  mocks.fetch.mockResolvedValueOnce({
    ok: false,
    json: async () => ({ error: 'Temporary storage error' })
  });
  render(<PdfViewer ebookId="ebook-1" />);
  expect(
    await screen.findByText('Temporary storage error')
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('PDF page 1')).toBeInTheDocument();
  expect(mocks.fetch).toHaveBeenCalledTimes(2);
});

it('does not display a delayed PDF response after sign-out', async () => {
  let resolveResponse!: (value: unknown) => void;
  mocks.fetch.mockReturnValueOnce(
    new Promise((resolve) => {
      resolveResponse = resolve;
    })
  );
  const { rerender, container } = render(<PdfViewer ebookId="ebook-1" />);
  await waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(1));
  mocks.auth.isSignedIn = false;
  rerender(<PdfViewer ebookId="ebook-1" />);
  await act(async () => {
    resolveResponse({
      ok: true,
      headers: new Headers({ 'content-type': 'application/pdf' }),
      blob: async () => new Blob(['pdf'])
    });
  });
  await screen.findByText(/로그인이 필요합니다/);
  expect(screen.queryByText('PDF page 1')).toBeNull();
  expect(container.querySelector('svg pattern text')).toBeNull();
  expect(mocks.createUrl).not.toHaveBeenCalled();
});
