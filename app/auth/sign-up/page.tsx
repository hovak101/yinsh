import { SignUpForm } from "@/components/sign-up-form";

export default function Page() {
  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-sm">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-white/90"
            style={{ textShadow: '0 1px 3px rgba(0,0,0,0.9)' }}>
            Yinsh
          </h1>
          <p className="text-sm text-white/50 mt-1">Abstract strategy, online.</p>
        </div>
        <SignUpForm />
      </div>
    </div>
  );
}
