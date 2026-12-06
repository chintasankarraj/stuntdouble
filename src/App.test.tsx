import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './App';

afterEach(() => {
  cleanup();
});

describe('StuntDouble App UI', () => {
  it('opens in X-Ray mode on default scenario and streams + snaps back AI reply', () => {
    render(<App />);

    expect(screen.getByText('StuntDouble')).toBeTruthy();
    expect(screen.getByText('RAM-ONLY · 0 NETWORK CALLS')).toBeTruthy();

    // Default scenario opens in X-Ray mode highlighting raw secrets and [ORG_1] in Step 2
    expect(screen.getAllByText(/NexusPay/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText('[ORG_1]').length).toBeGreaterThan(0);

    // Click Simulate AI Reply to start live stream, then click again to complete immediately
    const simulateBtn = screen.getByRole('button', { name: /^Simulate AI Reply$/i });
    fireEvent.click(simulateBtn);
    fireEvent.click(screen.getByRole('button', { name: /^Streaming/i }));

    // Restored output counter should appear with zero unmatched tokens
    expect(screen.getByText(/token replacements? snapped back/i)).toBeTruthy();
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it('adds custom term and clears everything on Panic Wipe', () => {
    render(<App />);

    const input = screen.getByPlaceholderText(/Add company, person, or project name/i);
    fireEvent.change(input, { target: { value: 'merchantbank.com' } });
    fireEvent.submit(input.closest('form')!);

    const wipeBtn = screen.getByRole('button', { name: /Panic Wipe/i });
    fireEvent.click(wipeBtn);

    const rawBox = screen.getByPlaceholderText(/Paste \.env secrets/i) as HTMLTextAreaElement;
    expect(rawBox.value).toBe('');
    expect(screen.getByText(/RAM Wiped Clean/i)).toBeTruthy();
  });

  it('switches cleanly between X-Ray and Edit modes', () => {
    render(<App />);

    // Starts in X-Ray on loaded scenario; switch to Edit
    const editBtn = screen.getByRole('button', { name: /Edit/i });
    fireEvent.click(editBtn);
    expect(screen.getByPlaceholderText(/Paste \.env secrets/i)).toBeTruthy();

    // Switch back to X-Ray
    const xrayBtn = screen.getByRole('button', { name: /X-Ray/i });
    fireEvent.click(xrayBtn);
    expect(screen.queryByPlaceholderText(/Paste \.env secrets/i)).toBeNull();
  });

  it('shows custom floating glass tooltip when hovering a masked token', () => {
    render(<App />);

    const tokens = screen.getAllByText('[ORG_1]');
    fireEvent.mouseEnter(tokens[0]);

    expect(screen.getByText(/Shields:/i)).toBeTruthy();
    fireEvent.mouseLeave(tokens[0]);
  });

  it('renders Watch Live Demo button and IDE status footers', () => {
    render(<App />);

    expect(screen.getByRole('button', { name: /Watch Live Demo/i })).toBeTruthy();
    expect(screen.getByText(/0 raw secrets exposed/i)).toBeTruthy();
    expect(screen.getByText(/Drop \.env \/ \.sql \/ \.json \/ \.log/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Download Safe Prompt/i })).toBeTruthy();
  });

  it('opens and filters the quick command palette', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Commands/i }));
    const searchInput = screen.getByPlaceholderText(/Type a command, scenario, or mode/i);
    expect(searchInput).toBeTruthy();

    fireEvent.change(searchInput, { target: { value: 'Strict' } });
    expect(screen.getByText(/Mode: Strict/i)).toBeTruthy();
  });
});
