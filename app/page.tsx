export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6 py-16">
      <p className="text-sm font-medium uppercase tracking-[0.2em] text-accent">
        DineScan
      </p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight text-olive">
        Scan the QR on your table to open the menu.
      </h1>
      <p className="mt-4 text-base leading-7 text-muted">
        Browse dishes, add items to your cart, and place an order from your
        phone. Kitchen updates show up on the tracking page after you order.
      </p>
    </main>
  );
}
