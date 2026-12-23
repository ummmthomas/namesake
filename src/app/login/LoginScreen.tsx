import GoogleButton from "@/components/GoogleButton";
import Nursery from "@/components/Nursery";

export default function LoginScreen({ next, error }: { next: string; error?: string }) {
  return (
    <Nursery home="/" title="Sign in" foot={<GoogleButton next={next} />}>
      <p>Your swipes, matches and ratings are saved to your account, so they follow you to any device.</p>
      {error && (
        <p className="err" role="alert">
          Sign-in didn&apos;t finish: {error}
        </p>
      )}
    </Nursery>
  );
}
