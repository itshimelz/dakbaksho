export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startBackgroundArrivalSweeper } = await import('@/lib/postal/background-sweeper');
    startBackgroundArrivalSweeper();
  }
}
