export default function DemoPay() {
  return (
    <section className="bg-[#f4efe6]">
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-[28px] font-medium uppercase text-[#13302a]">Bank transfer page</h1>
        <p className="mt-4 text-[15px] leading-relaxed text-[#4a5550]">In a real claim this button opens the secure payment page for the fee. In the demo, go back and tap “7. Fee paid” to see what the owner sees once payment clears.</p>
        <a className="mt-6 inline-block underline" href="/demo">Back to the demo</a>
      </div>
    </section>
  );
}
