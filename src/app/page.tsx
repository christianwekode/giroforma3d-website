import { Advantages } from "@/components/home/advantages";
import { CalculatorTeaser } from "@/components/home/calculator-teaser";
import { Categories } from "@/components/home/categories";
import { Contact } from "@/components/home/contact";
import { Faq } from "@/components/home/faq";
import { Gallery } from "@/components/home/gallery";
import { Hero } from "@/components/home/hero";
import { HowItWorks } from "@/components/home/how-it-works";

export default function HomePage() {
  return (
    <>
      <Hero />
      <div className="gutter flex flex-col gap-16 py-16 tablet:gap-20 tablet:py-20 desktop:gap-30 desktop:py-30">
        <Advantages />
        <CalculatorTeaser />
        <Gallery />
        <Categories />
        <HowItWorks />
        <Faq />
        <Contact />
      </div>
    </>
  );
}
