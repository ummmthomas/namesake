import GoogleButton from "@/components/GoogleButton";
import Nursery from "@/components/Nursery";

/** What signed-out visitors see. `local` is a name from their own country, when we have one. */
export default function HomeScreen({ local }: { local?: string }) {
  return (
    <Nursery
      names={[local ?? "Seren", "Ruairí", "Saoirse"]}
      title="Find the name you both love"
      foot={
        <>
          <GoogleButton />
          <p className="tip">Sign in, then invite your partner or accept their invite.</p>
        </>
      }
    >
      <p>Swipe through thousands of baby names, each on your own phone. When you both swipe right, it&apos;s a match.</p>
      <p>See how popular each name has been across the UK, Ireland, much of Europe, the US, Canada and Australia.</p>
    </Nursery>
  );
}
