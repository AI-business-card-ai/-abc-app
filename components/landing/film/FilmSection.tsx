import Flow from '@/components/landing/motion/Flow'
import T from '@/components/landing/T'
import FilmPlayer from './FilmPlayer'

/** The whole way in three short films. They play beside the text: nobody has to watch them to go on. */
export default function FilmSection() {
  return (
    <section id="film" className="film" aria-labelledby="film-title">
      <Flow />
      <div className="wrap film-top">
        <h2 id="film-title"><T en={<>Before, at and <br />after <em>the fair.</em></>} de={<>Vor, auf und <br />nach <em>der Messe.</em></>} /></h2>
        <p className="text">
          <T
            en="One story in three short films. The screens are ABC Card with sample data. What you see before the fair is a concept: Event & Expo Intelligence is still to come."
            de="Eine Geschichte in drei kurzen Filmen. Die Bildschirme zeigen ABC Card mit Beispieldaten. Was vor der Messe passiert, ist noch ein Konzept: Event & Expo Intelligence ist in Planung."
          />
        </p>
      </div>
      <FilmPlayer />
    </section>
  )
}
