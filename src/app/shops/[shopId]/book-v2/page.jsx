import { BookingScreenV2 } from "@/screens/BookingScreenV2.jsx";

// Preview of the new "Book now" layout. The live flow stays at /shops/[shopId]/book.
export default async function BookingPreviewPage({ params }) {
  const { shopId } = await params;
  return <BookingScreenV2 shopId={shopId} />;
}
