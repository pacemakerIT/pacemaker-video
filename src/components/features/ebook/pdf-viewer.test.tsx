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

it('loads the API PDF and reports page progress', async () => {
  const onPageChange = vi.fn();
  render(<PdfViewer ebookId="ebook-1" onPageChange={onPageChange} />);
  await screen.findByText('PDF page 1');
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled()
  );
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
  await waitFor(() => expect(onPageChange).toHaveBeenLastCalledWith(2, 2));
  expect(mocks.fetch).toHaveBeenCalledWith(
    '/api/ebooks/ebook-1',
    expect.objectContaining({ cache: 'no-store' })
  );
});

it('resumes from the saved page when the PDF loads', async () => {
  const onPageChange = vi.fn();
  render(
    <PdfViewer ebookId="ebook-1" initialPage={2} onPageChange={onPageChange} />
  );

  await screen.findByText('PDF page 2');
  await waitFor(() => expect(onPageChange).toHaveBeenLastCalledWith(2, 2));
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

it('removes the document on sign-out and releases the PDF URL', async () => {
  const { rerender } = render(<PdfViewer ebookId="ebook-1" />);
  await screen.findByText('PDF page 1');
  mocks.auth.isSignedIn = false;
  rerender(<PdfViewer ebookId="ebook-1" />);
  expect(screen.queryByText('PDF page 1')).toBeNull();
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

it('rejects storage URLs returned in place of a PDF', async () => {
  mocks.fetch.mockResolvedValue({
    ok: true,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ url: 'https://storage.example.com/signed.pdf' })
  });
  render(<PdfViewer ebookId="ebook-1" />);
  expect(await screen.findByText(/PDF 응답 형식/)).toBeInTheDocument();
  expect(screen.queryByText('PDF page 1')).toBeNull();
  expect(mocks.createUrl).not.toHaveBeenCalled();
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
