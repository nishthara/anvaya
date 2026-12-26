import { en } from '../../copy/en'

export function WelcomePicture() {
  return (
    <>
      <img className="page-picture-img" src="/grandmother.jpg" alt={en.welcome.pictureAlt} />
      <div className="page-picture-caption">
        <p className="page-picture-quote">{en.welcome.quote}</p>
        <p className="page-picture-quote-ta" lang="ta">
          {en.welcome.quoteTa}
        </p>
      </div>
    </>
  )
}
