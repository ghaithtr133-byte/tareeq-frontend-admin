"use client";

import { ContentImageCard, type ContentImageCardProps } from "@/components/content/content-image-card";

type CountryImageCardProps = ContentImageCardProps;

export function CountryImageCard(props: CountryImageCardProps) {
  return (
    <ContentImageCard manualUrlPlaceholder="https://example.com/country-cover.jpg" {...props} />
  );
}

